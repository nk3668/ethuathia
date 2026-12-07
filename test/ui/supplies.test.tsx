// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ITEM_CALLING_SALT } from '../../src/content';
import { newProfile, supplyStock } from '../../src/meta';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { TownPanel } from '../../src/ui/town/TownPanel';

beforeEach(() => {
  resetProfileStore();
  useRunStore.getState().openPrepare();
});

afterEach(() => {
  cleanup();
  resetProfileStore();
});

describe('Guild Hall Supplies UI (ETH-173)', () => {
  it('shows Calling salt stock, disables Buy when unaffordable, and buys on click', async () => {
    const user = userEvent.setup();
    const p = newProfile();
    useProfileStore.setState({ profile: { ...p, currencies: { ...p.currencies, trophies: 100 } } });
    render(<TownPanel />);

    const region = screen.getByRole('region', { name: 'Guild Supplies' });
    expect(within(region).getByTestId(`town-supply-stock-${ITEM_CALLING_SALT.id}`).textContent).toContain('0 / 10');
    const btn = within(region).getByRole('button', { name: /Buy 1/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);

    // Give 200 Trophies and buy 1.
    act(() => {
      useProfileStore.setState({ profile: { ...p, currencies: { ...p.currencies, trophies: 200 } } });
    });
    const activeBtn = within(region).getByRole('button', { name: /Buy 1/ });
    expect((activeBtn as HTMLButtonElement).disabled).toBe(false);
    await user.click(activeBtn);

    expect(supplyStock(useProfileStore.getState().profile, ITEM_CALLING_SALT.id)).toBe(1);
    expect(useProfileStore.getState().profile.currencies.trophies).toBe(50);
    expect(within(region).getByTestId(`town-supply-stock-${ITEM_CALLING_SALT.id}`).textContent).toContain('1 / 10');
  });
});

describe('Prepare Supplies UI (ETH-173)', () => {
  it('lets the player step packed Calling salt count up and down', async () => {
    const user = userEvent.setup();
    const p = newProfile();
    useProfileStore.setState({
      profile: {
        ...p,
        supplies: { stock: { [ITEM_CALLING_SALT.id]: 2 } },
      },
    });
    render(<PrepareScreen />);

    const panel = screen.getByTestId('prepare-supplies');
    expect(within(panel).getByTestId(`prepare-supply-count-${ITEM_CALLING_SALT.id}`).textContent).toContain('Packing: 0');
    await user.click(within(panel).getByRole('button', { name: 'Pack more Calling salt' }));
    expect(within(panel).getByTestId(`prepare-supply-count-${ITEM_CALLING_SALT.id}`).textContent).toContain('Packing: 1');
    await user.click(within(panel).getByRole('button', { name: 'Pack more Calling salt' }));
    expect(within(panel).getByTestId(`prepare-supply-count-${ITEM_CALLING_SALT.id}`).textContent).toContain('Packing: 2');
    await user.click(within(panel).getByRole('button', { name: 'Pack fewer Calling salt' }));
    expect(useProfileStore.getState().profile.prepare.choices.supplies.pack[ITEM_CALLING_SALT.id]).toBe(1);
  });
});
