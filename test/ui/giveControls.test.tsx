// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ITEM_MENDING_DRAUGHT } from '../../src/content';
import { createRun, getEntity, HANDOVER_SWAP_CAP, moveEntity, snapshot } from '../../src/sim';
import { giveReason } from '../../src/sim/items/handover';
import { carryLimit } from '../../src/sim/items/inventory';
import { GiveControls } from '../../src/ui/shell/GiveControls';

afterEach(cleanup);

describe('Give controls capacity', () => {
  it.each([
    { qty: 2, free: 2, allowed: true },
    { qty: 2, free: 1, allowed: false },
    { qty: 1, free: 1, allowed: true },
  ])('handles $qty potions with $free free capacity', ({ qty, free, allowed }) => {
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
    ally.inventory.items = Array.from({ length: carryLimit(state, ally) - free }, () => ({ def, qty: 1 }));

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
        expect(screen.getByRole('button', { name: label, description: /\(Mira can only carry 1 more\.\)/ })).toBe(button);
      }
    }
  });
});
