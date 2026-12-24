// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TOOLTIP_OPEN_DELAY_MS } from '../../src/ui/kit';
import { MapControls } from '../../src/ui/map/MapControls';
import { MenuButton } from '../../src/ui/shell/MenuButton';
import { AutoPauseQuickMenu } from '../../src/ui/shell/TopBarControls';
import { useRunStore } from '../../src/ui/stores/runStore';

beforeEach(() => useRunStore.setState({ screen: 'run' }));
afterEach(cleanup);

const afterHoverDelay = () => act(() => new Promise((resolve) => setTimeout(resolve, TOOLTIP_OPEN_DELAY_MS + 50)));

describe.each([
  { name: 'auto-pause', element: <AutoPauseQuickMenu />, label: /^Auto-pause/, menu: 'dialog', tabs: 1 },
  { name: 'Menu', element: <MenuButton narrow={false} />, label: /Menu/, menu: 'menu', tabs: 1 },
  { name: 'Legend', element: <MapControls />, label: /^Legend/, menu: 'region', tabs: 3 },
])('the $name button’s tooltip (ETH-402)', ({ element, label, menu, tabs }) => {
  it('closes when the menu opens and stays closed while it is open, on hover and focus', async () => {
    const user = userEvent.setup();
    render(element);
    const trigger = screen.getByRole('button', { name: label });

    await user.hover(trigger);
    await screen.findByRole('tooltip');
    expect(trigger.getAttribute('aria-describedby')).not.toBeNull();

    await user.click(trigger);
    expect(screen.getByRole(menu)).toBeTruthy();
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(trigger.getAttribute('aria-describedby')).toBeNull();

    await user.unhover(trigger);
    await user.hover(trigger);
    await afterHoverDelay();
    expect(screen.queryByRole('tooltip')).toBeNull();
    await act(async () => trigger.focus());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('stays closed when Escape closes the menu with focus on the button, then works again', async () => {
    const user = userEvent.setup();
    render(element);
    const trigger = screen.getByRole('button', { name: label });

    for (let i = 0; i < tabs; i++) await user.tab();
    expect(document.activeElement).toBe(trigger);
    await screen.findByRole('tooltip');
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    await act(async () => screen.getByRole(menu).querySelector<HTMLElement>('input, button')?.focus());

    await user.keyboard('{Escape}');
    expect(screen.queryByRole(menu)).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByRole('tooltip')).toBeNull();

    await user.hover(trigger);
    expect((await screen.findByRole('tooltip')).id).toBe(trigger.getAttribute('aria-describedby'));
  });

  it('does not open from a hover delay that ends after the menu has opened', async () => {
    const user = userEvent.setup();
    render(element);
    await user.click(screen.getByRole('button', { name: label }));
    await afterHoverDelay();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
