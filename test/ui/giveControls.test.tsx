// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ITEM_MENDING_DRAUGHT } from '../../src/content';
import { createRun, ensureFloor, getEntity, HANDOVER_SWAP_CAP, moveEntity, snapshot, step, waitDecide } from '../../src/sim';
import { giveReason } from '../../src/sim/items/handover';
import { addToInventory, carryLimit } from '../../src/sim/items/inventory';
import { GiveControls } from '../../src/ui/shell/GiveControls';
import { PartyColumn } from '../../src/ui/shell/PartyColumn';
import { SidePanel } from '../../src/ui/shell/SidePanel';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { useSimStore } from '../../src/ui/stores/simStore';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useSimStore.setState(useSimStore.getInitialState(), true);
  useUiStore.setState(useUiStore.getInitialState(), true);
});

describe('Give controls capacity', () => {
  it.each([false, true])('queues cross-floor gives subject to capacity with possession=%s', (possessed) => {
    const state = createRun({
      party: [
        { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' },
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      depth: 2,
      floorText: ['###########', '#@.......>#', '#.........#', '###########'],
      monsters: false,
      handover: HANDOVER_SWAP_CAP,
    }, 3);
    const [giverId, allyId] = state.party;
    if (giverId === undefined || allyId === undefined) throw new Error('Expected two party members');
    const giver = getEntity(state, giverId);
    const ally = getEntity(state, allyId);
    ensureFloor(state, 'd2');
    moveEntity(state, allyId, 'd2', { x: 1, y: 1 });
    const def = ITEM_MENDING_DRAUGHT.id;
    giver.inventory = { items: [{ def, qty: 2 }] };
    ally.inventory = { items: [] };
    addToInventory(ally, { def, qty: carryLimit(state, ally) - 1 });
    const view = snapshot(state).domains.items.members[giverId];
    if (view?.items[0] === undefined || view.share === undefined) throw new Error('Expected a shareable item');
    render(<GiveControls id={giverId} index={0} item={view.items[0]} share={view.share} possessed={possessed} />);
    const send = vi.spyOn(useSimStore.getState(), 'send');
    const now = screen.getByRole('button', { name: 'Now', description: /Mira is on another floor\./ });
    expect(now).toHaveProperty('disabled', true);
    const stairs = screen.getByRole('button', { name: 'At next stairs', description: /Mira can only carry 1 more\./ });
    expect(stairs).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByRole('combobox', { name: /quantity at stairs/ }), { target: { value: '1' } });
    const enabled = screen.getByRole('button', { name: 'At next stairs' });
    expect(enabled).toHaveProperty('disabled', false);
    fireEvent.click(enabled);
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'queueGive', actor: giverId, index: 0, to: allyId, qty: 1 });
  });

  it.each([
    { qty: 2, free: 2, allowed: true },
    { qty: 2, free: 1, allowed: false },
    { qty: 1, free: 1, allowed: true },
    { qty: 3, free: 1, allowed: false },
  ])('handles $qty potions with $free free capacity', async ({ qty, free, allowed }) => {
    const state = createRun({
      party: [
        { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' },
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      depth: 1,
      floorText: ['###########', '#@........#', '#.........#', '###########'],
      monsters: false,
      handover: HANDOVER_SWAP_CAP,
    }, 3);
    const [giverId, allyId] = state.party;
    if (giverId === undefined || allyId === undefined) throw new Error('Expected two party members');
    const giver = getEntity(state, giverId);
    const ally = getEntity(state, allyId);
    moveEntity(state, ally.id, giver.floor, { x: giver.pos.x + 1, y: giver.pos.y });

    const def = ITEM_MENDING_DRAUGHT.id;
    giver.inventory = { items: [{ def, qty }] };
    ally.inventory = { items: [] };
    addToInventory(ally, { def, qty: carryLimit(state, ally) - free });

    const view = snapshot(state).domains.items.members[giver.id];
    if (view?.items[0] === undefined || view.share === undefined) throw new Error('Expected a shareable item');
    expect(view.items[0].weight).toBe(qty);
    expect(view.share.allies[0]?.free).toBe(free);
    render(<GiveControls id={giver.id} index={0} item={view.items[0]} share={view.share} possessed={false} />);

    for (const [label, adjacentOnly] of [['Now', true], ['At next stairs', false]] as const) {
      expect(giveReason(state, giver, ally, 0, qty, adjacentOnly) === null).toBe(allowed);

      const button = screen.getByRole('button', { name: label });
      expect(button).toHaveProperty('disabled', !allowed);
      if (!allowed) {
        expect(screen.getByRole('button', { name: label, description: /Mira can only carry 1 more\./ })).toBe(button);
      }
    }
    if (qty === 1 && allowed) {
      fireEvent.focus(screen.getByRole('button', { name: 'At next stairs' }));
      const tip = (await screen.findByRole('tooltip')).textContent;
      expect(tip).toContain('Pass Mending draught to the ally');
      expect(tip).not.toContain('1 ×');
    }
    if (qty === 3) {
      const selector = screen.getByRole('combobox', { name: /quantity at stairs/ });
      expect(selector).toHaveProperty('value', '2');
      expect(screen.getAllByRole('option').slice(1).map((option) => option.textContent)).toEqual(['1', '2']);
      fireEvent.change(selector, { target: { value: '1' } });

      const send = vi.spyOn(useSimStore.getState(), 'send');
      const stairs = screen.getByRole('button', { name: 'At next stairs' });
      expect(stairs).toHaveProperty('disabled', false);
      expect(screen.getByRole('button', { name: 'Now' })).toHaveProperty('disabled', true);
      fireEvent.click(stairs);
      expect(send).toHaveBeenCalledWith({ type: 'queueGive', actor: giver.id, index: 0, to: ally.id, qty: 1 });
    }
  });

  it('omits 1 × for a single stairs quantity and includes N × for multiple copies', async () => {
    const state = createRun({
      party: [
        { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' },
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      depth: 1,
      floorText: ['###########', '#@........#', '#.........#', '###########'],
      monsters: false,
      handover: HANDOVER_SWAP_CAP,
    }, 3);
    const [giverId, allyId] = state.party;
    if (giverId === undefined || allyId === undefined) throw new Error('Expected two party members');
    const giver = getEntity(state, giverId);
    const ally = getEntity(state, allyId);
    moveEntity(state, ally.id, giver.floor, { x: giver.pos.x + 1, y: giver.pos.y });
    giver.inventory = { items: [{ def: ITEM_MENDING_DRAUGHT.id, qty: 3 }] };
    ally.inventory = { items: [] };

    const view = snapshot(state).domains.items.members[giver.id];
    if (view?.items[0] === undefined || view.share === undefined) throw new Error('Expected a shareable item');
    render(<GiveControls id={giver.id} index={0} item={view.items[0]} share={view.share} possessed={false} />);

    const stairs = screen.getByRole('button', { name: 'At next stairs' });
    fireEvent.focus(stairs);
    expect((await screen.findByRole('tooltip')).textContent).toContain('Pass 2 × Mending draught to the ally');
    fireEvent.blur(stairs);

    fireEvent.change(screen.getByRole('combobox', { name: /quantity at stairs/ }), { target: { value: '1' } });
    fireEvent.focus(stairs);
    const singleTip = (await screen.findByRole('tooltip')).textContent;
    expect(singleTip).toContain('Pass Mending draught to the ally');
    expect(singleTip).not.toContain('1 ×');
  });
});

it('keeps queue warnings and cancellation available in a fallen giver’s details', () => {
  const state = createRun({
    party: ['Brannoc', 'Mira'].map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' })),
    depth: 2, floorText: ['###########', '#@.......>#', '#.........#', '###########'],
    monsters: false, handover: HANDOVER_SWAP_CAP,
  }, 3);
  const [actor, to] = state.party;
  if (actor === undefined || to === undefined) throw new Error('Expected two party members');
  const giver = getEntity(state, actor);
  if (giver.actor === undefined) throw new Error('Expected a giver');
  giver.inventory = { items: [{ def: ITEM_MENDING_DRAUGHT.id, qty: 1 }] };
  step(state, [{ type: 'queueGive', actor, to, index: 0 }], { decide: waitDecide });
  giver.actor.hp = 0;
  useSimStore.getState().receiveSnapshot(snapshot(state));
  useUiStore.getState().select(null);
  const send = vi.spyOn(useSimStore.getState(), 'send');
  render(
    <>
      <PartyColumn compact={false} />
      <SidePanel />
    </>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Brannoc' }));
  expect(screen.getByText(/Brannoc has fallen.*cancel at the next stairs/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(send).toHaveBeenCalledWith({ type: 'unqueueGive', actor, index: 0 });
});
